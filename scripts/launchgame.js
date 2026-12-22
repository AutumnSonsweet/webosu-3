// Canvas resolution (backbuffer pixels per CSS pixel). Fill rate is the
// cost that scales with it: the full-screen background and every
// additive sprite are shaded once per backbuffer pixel. The default, "1",
// draws every device pixel; "auto" caps HiDPI screens at 1.5x (2x shades
// 1.78x as many pixels); the other choices scale the device pixel ratio.
function renderResolution() {
  const dpr = window.devicePixelRatio || 1;
  const choice = String((window.game && window.game.renderScale) || "1");
  let r;
  if (choice === "auto") r = Math.min(dpr, 1.5);
  else {
    const f = parseFloat(choice);
    r = (f > 0 && f <= 1) ? dpr * f : dpr;
  }
  return Math.max(0.5, r);
}

// PIXI.PrepareSystem registered (once: launch below)
var prepareRegistered = false;

// Low-latency rendering lets the display read the canvas while it is
// being drawn: there is no compositor holding the finished frame. A frame
// that starts with a clear then shows a bare background whenever the
// display reads it between the clear and the last sprite: the flicker.
// Chrome's advice for desynchronized canvases: keep the drawing buffer
// (otherwise the browser clears it between frames) and draw each frame
// offscreen, then copy it over in one pass that never clears. The copy
// is a single full-screen opaque sprite, so every pixel is replaced.
function makeFramePresenter(renderer) {
  let target = null;
  const sprite = new PIXI.Sprite();
  const blit = new PIXI.Container();
  blit.addChild(sprite);
  const present = function (stage) {
    const w = renderer.screen.width, h = renderer.screen.height, res = renderer.resolution;
    if (!target || target.width !== w || target.height !== h || target.source.resolution !== res) {
      const old = target;
      target = PIXI.RenderTexture.create({ width: w, height: h, resolution: res });
      sprite.texture = target;
      if (old) old.destroy(true);
    }
    renderer.render({ container: stage, target: target, clear: true, clearColor: renderer.background.colorRgba });
    renderer.render({ container: blit, clear: false });
  };
  present.destroy = function () {
    blit.destroy({ children: true });
    if (target) target.destroy(true);
    target = null;
  };
  return present;
}

// game.stage is made once (initgame.js) and outlives every play. Whatever
// a play leaves on it is drawn, frozen, over the next maps: the cursor
// trail of the last play once stayed on screen this way. Empty it when a
// play ends and before one starts (a background still loading at the
// quit can land on it afterwards).
function clearGameStage(stage) {
  if (!stage) return;
  for (const child of stage.removeChildren()) {
    try { child.destroy({ children: true, texture: false }); } catch (e) { console.debug("stage child not destroyed:", e); }
  }
}

// ---- phones and tablets, and Back ----
// The playfield is 4:3: on a phone held upright it is a strip a third of
// the screen high, so maps are played sideways. A map goes fullscreen at
// the tap that opens it, where the browser can, and sideways where it can
// lock the orientation (Android, in fullscreen); elsewhere (iPhone) a note
// asks to turn the phone, and the map waits, paused, while it is upright.
// In that fullscreen, Android's Back (the key or the edge swipe) belongs to
// the browser, which leaves fullscreen (the page cannot keep it): the map
// pauses, and a tap on the pause menu (Quit aside) or on the note goes
// back to fullscreen. Back again keeps it paused there. Installed as an
// app (manifest.webmanifest), WebOsu is fullscreen without the browser's
// fullscreen: a map only turns sideways, and Back pauses and continues as
// anywhere else. Each try is kept for the performance report (Settings,
// Display).
// Back, on any device, pauses the map instead of leaving the page: the map
// has its own history entry, and going back from it pauses, or continues
// from the pause menu (as Esc), or leaves the results. It is put back each
// time, and taken away when the map closes.
const handheld = {
  open: false,       // a map is open
  sideways: false,   // fullscreen and the orientation lock were asked for
  fullscreen: false, // this put the page in fullscreen
  locked: false,     // this locked the orientation
  upright: false,
  note: null,
  early: false,      // asked for at the tap, the map not open yet
  last: null,        // the last try: what was asked and how it went
  refusedSaid: false,
  backSaid: false,   // told once a visit why Back left fullscreen
};
// a phone or tablet: no hover and a coarse pointer; or, in a browser that
// says it hovers (a stylus, a desktop mode), a touch screen and a phone's
// name
function isHandheld() {
  try {
    if (window.matchMedia("(hover: none) and (pointer: coarse)").matches) return true;
    const uad = navigator.userAgentData;
    if (uad && uad.mobile) return true;
    return (navigator.maxTouchPoints || 0) > 0 &&
      /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|OpenHarmony/i.test(navigator.userAgent || "");
  } catch (e) { return false; }
}
// fullscreen as each browser has it: some only with the webkit prefix,
// some without a promise
function fullscreenNow() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}
function fullscreenApi() {
  const el = document.documentElement;
  return el.requestFullscreen ? "standard" : el.webkitRequestFullscreen ? "webkit" : "";
}
const FS_CHANGE = ["fullscreenchange", "webkitfullscreenchange"];
const FS_ERROR = ["fullscreenerror", "webkitfullscreenerror"];
// without a promise: the change says it worked; an error, or a second
// without the change, that it did not
function whenFullscreen() {
  return new Promise(function (resolve, reject) {
    if (fullscreenNow()) { resolve(); return; }
    let timer = 0;
    const done = function (ok) {
      clearTimeout(timer);
      FS_CHANGE.forEach(function (t) { document.removeEventListener(t, onChange); });
      FS_ERROR.forEach(function (t) { document.removeEventListener(t, onError); });
      if (ok) resolve(); else reject(new Error("refused"));
    };
    const onChange = function () { if (fullscreenNow()) done(true); };
    const onError = function () { done(false); };
    FS_CHANGE.forEach(function (t) { document.addEventListener(t, onChange); });
    FS_ERROR.forEach(function (t) { document.addEventListener(t, onError); });
    timer = setTimeout(function () { done(!!fullscreenNow()); }, 1000);
  });
}
function enterFullscreen() {
  const el = document.documentElement;
  try {
    if (el.requestFullscreen) {
      const p = el.requestFullscreen({ navigationUI: "hide" });
      return p && typeof p.then === "function" ? p : whenFullscreen();
    }
    if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
      return whenFullscreen();
    }
  } catch (e) { return Promise.reject(e); }
  return Promise.reject(new Error("no fullscreen"));
}
function leaveFullscreen() {
  try {
    const p = document.exitFullscreen ? document.exitFullscreen()
      : document.webkitExitFullscreen ? document.webkitExitFullscreen() : null;
    if (p && typeof p.catch === "function") p.catch(function (e) { console.debug("fullscreen not left:", e); });
  } catch (e) { console.debug("fullscreen not left:", e); }
}
function canLockSideways() {
  return !!(screen.orientation && typeof screen.orientation.lock === "function");
}
function canGoSideways() {
  return !!fullscreenApi() || canLockSideways();
}
function errorText(e) {
  if (!e) return "?";
  return [e.name, e.message].filter(Boolean).join(": ") || String(e);
}
// fullscreen, then sideways (most browsers lock only in fullscreen); in a
// tap or shortly after one
function goSideways() {
  const ua = navigator.userActivation;
  const last = handheld.last = {
    at: new Date().toTimeString().slice(0, 8),
    tap: ua ? (ua.isActive ? "yes" : "no") : "?",
    fullscreen: "", lock: "",
  };
  if (!canGoSideways()) { last.fullscreen = last.lock = "not in this browser"; return; }
  handheld.sideways = true;
  // refused: called if the screen may not be turned
  const lock = function (refused) {
    if (!canLockSideways()) { last.lock = "not in this browser"; return; }
    last.lock = "asked";
    screen.orientation.lock("landscape").then(function () {
      handheld.locked = true;
      last.lock = "ok";
    }, function (e) {
      last.lock = "refused (" + errorText(e) + ")";
      if (refused) refused();
    });
  };
  if (fullscreenNow()) { last.fullscreen = "already"; lock(); return; }
  if (appWindow()) {
    // installed, fullscreen already, and Back is the page's: sideways
    // only; where the app may not turn, the browser's fullscreen after all
    last.fullscreen = "app window";
    lock(function () { if (fullscreenApi() && !fullscreenNow()) browserFullscreen(last, lock); });
    return;
  }
  if (!fullscreenApi()) { last.fullscreen = "not in this browser"; lock(); return; }
  browserFullscreen(last, lock);
}
// the browser's fullscreen, then sideways
function browserFullscreen(last, lock) {
  last.fullscreen = "asked";
  enterFullscreen().then(function () {
    handheld.fullscreen = true;
    last.fullscreen = "ok";
    lock();
  }, function (e) {
    last.fullscreen = "refused (" + errorText(e) + ")";
    // once a visit, for a tap that asked: why, for a report
    if (last.tap !== "no" && !handheld.refusedSaid && window.webosuMenu) {
      handheld.refusedSaid = true;
      const said = "The browser did not allow fullscreen (" + errorText(e) + ").";
      window.webosuMenu.notify(said, { ms: 8000 });
    }
  });
}
// Installed and opened as an app (the manifest asks for fullscreen; iOS
// gives standalone): no browser around it, and Back goes to the page. The
// browser's own fullscreen matches display-mode: fullscreen too: not that.
function appWindow() {
  try {
    if (fullscreenNow()) return false;
    return window.matchMedia("(display-mode: fullscreen)").matches ||
      window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  } catch (e) { return false; }
}
// the performance report's line
function sidewaysReport() {
  const l = handheld.last;
  return "handheld " + (isHandheld() ? "yes" : "no") +
    ", app window " + (appWindow() ? "yes" : "no") +
    ", fullscreen API " + (fullscreenApi() || "none") +
    ", orientation lock " + (canLockSideways() ? "yes" : "no") +
    ", now " + (fullscreenNow() ? "fullscreen" : "not fullscreen") +
    (l ? "; last try " + l.at + " (in a tap: " + l.tap + "): fullscreen " + l.fullscreen + ", lock " + (l.lock || "not asked")
      : "; no try yet");
}
function paintUpright() {
  handheld.upright = handheld.open && isHandheld() && window.innerHeight > window.innerWidth;
  if (handheld.note) handheld.note.hidden = !handheld.upright;
}
function makeUprightNote() {
  const note = document.createElement("div");
  note.className = "upright-note";
  note.hidden = true;
  note.innerHTML = '<svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><rect x="16" y="6" width="16" height="28" rx="3" fill="none" stroke="currentColor" stroke-width="2.4"/>' +
    '<path d="M10 40a16 16 0 0 0 28 0" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M34 35l4 5 5-3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const title = document.createElement("strong");
  title.textContent = "Turn your phone sideways to play";
  note.appendChild(title);
  if (canGoSideways()) {
    // a tap anywhere on it; the button shows it
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Fullscreen, sideways";
    note.appendChild(btn);
    note.addEventListener("click", goSideways);
  }
  // taps here are not the game's
  ["touchstart", "touchmove", "touchend", "mousedown"].forEach(function (t) {
    note.addEventListener(t, function (e) { e.stopPropagation(); });
  });
  return note;
}
// what happened in play, for the performance report (perfreport.js)
function playNote(kind, detail) {
  if (window.perfReport && window.perfReport.note) window.perfReport.note(kind, detail);
}
document.addEventListener("visibilitychange", function () {
  if (handheld.open) playNote("visibility", document.visibilityState);
});
let backArmed = false, backDropping = false;
function armBack() {
  try { history.pushState({ webosuGame: true }, ""); backArmed = true; } catch (e) { console.debug("back button not armed:", e); }
}
window.addEventListener("popstate", function () {
  if (backDropping) { backDropping = false; return; }
  if (!backArmed) return;
  backArmed = false;
  if (!handheld.open || !window.app) return;
  playNote("back", fullscreenNow() ? "in fullscreen" : appWindow() ? "app window" : "not fullscreen");
  const pb = window.playback;
  if (pb && pb.ended) { pb.quit(); return; } // the results: Back leaves
  if (pb && pb.audioReady) {
    if (!window.game.paused) pb.pause("back");
    // out of the fullscreen it wants (Back left it): stays paused until a
    // tap, which can go back to it
    else if (handheld.sideways && !fullscreenNow() && !appWindow() && canGoSideways()) { /* stay */ }
    else {
      const cont = document.getElementById("pausebtn-continue");
      if (cont && cont.onclick) cont.click();
    }
  }
  armBack();
});
window.addEventListener("resize", paintUpright);
FS_CHANGE.forEach(function (type) {
  document.addEventListener(type, function () {
    if (handheld.open) playNote(type, fullscreenNow() ? "in" : "out");
    if (fullscreenNow()) return;
    // left the fullscreen this asked for (Android's Back): pause
    const was = handheld.fullscreen;
    handheld.fullscreen = false;
    handheld.locked = false;
    const pb = window.playback;
    if (was && handheld.open && pb && !window.game.paused && !pb.ended) {
      pb.pause("fullscreen left");
      // the browser takes Back (and the edge swipe) for its fullscreen
      // before the page; an installed app's Back is the page's (popstate)
      if (!handheld.backSaid && window.webosuMenu) {
        handheld.backSaid = true;
        window.webosuMenu.notify("Back leaves the browser's fullscreen before the game can see it. Install WebOsu as an app (browser menu: Install app, or Add to Home screen) and Back pauses instead.", { ms: 10000 });
      }
    }
  });
});
// a tap on the pause menu (Continue, Retry, or between them; not Quit)
// goes back to fullscreen and sideways
document.addEventListener("click", function (e) {
  if (!handheld.open || !handheld.sideways || fullscreenNow()) return;
  const t = e.target instanceof Element ? e.target : null;
  if (t && t.closest("#pause-menu, #pausebtn-continue, #pausebtn-retry") && !t.closest("#pausebtn-quit")) goSideways();
}, true);
// A tap that starts a map (a difficulty, Play again) allows fullscreen for a
// few seconds only, and the map may take longer to come (a download): so
// fullscreen and sideways at the tap itself, and let go of them if the map
// does not open after all.
function sidewaysForMap() {
  if (window.app || handheld.open || !isHandheld()) return;
  handheld.early = true;
  goSideways();
}
function noMapAfterAll() {
  if (!handheld.early || handheld.open) return;
  handheld.early = false;
  if (handheld.locked) {
    try { screen.orientation.unlock(); } catch (e) { console.debug("orientation not unlocked:", e); }
    handheld.locked = false;
  }
  if (handheld.fullscreen && fullscreenNow()) {
    handheld.fullscreen = false;
    leaveFullscreen();
  }
  handheld.sideways = false;
}
window.webosuSideways = { begin: sidewaysForMap, cancel: noMapAfterAll, report: sidewaysReport };
function openHandheld() {
  handheld.open = true;
  handheld.early = false;
  if (!handheld.note) {
    handheld.note = makeUprightNote();
    document.body.appendChild(handheld.note);
  }
  paintUpright();
  armBack();
}
// the game loop asks each frame: a map upright on a phone waits, paused
function pauseUpright(playback) {
  if (handheld.upright && playback && playback.audioReady && !window.game.paused && !playback.ended) playback.pause("upright");
}
function closeHandheld() {
  handheld.open = false;
  paintUpright();
  if (handheld.locked) {
    try { screen.orientation.unlock(); } catch (e) { console.debug("orientation not unlocked:", e); }
    handheld.locked = false;
  }
  if (handheld.fullscreen && fullscreenNow()) {
    handheld.fullscreen = false;
    leaveFullscreen();
  }
  handheld.sideways = false;
  // take the map's history entry away again
  if (backArmed) {
    backArmed = false;
    backDropping = true;
    history.back();
  }
}

// opts.mods: the mods of a play in History ("HD+DT"), for this play and its
// retries only (History's "Play again (original mods)"); else those chosen on
// the Mods screen.
async function launchOSU(osu, beatmapid, version, opts) {
  // NOTE: PIXI comes from window.PIXI, bridged by the initgame entry
  // module (v8 ships no global build). Difficulty launch is gated on
  // window.scriptReady, so the bridge always exists by the time we run.
  // select track
  let trackid = -1;
  // mode can be 0 or undefined
  for (let i = 0; i < osu.tracks.length; ++i)
    if (
      osu.tracks[i].metadata.BeatmapID == beatmapid ||
      (!osu.tracks[i].mode && osu.tracks[i].metadata.Version == version)
    )
      trackid = i;
  if (trackid == -1) {
    console.error("no such track: " + beatmapid + " " + version + "; the set has: " +
      osu.tracks.map(function (t) { return t.metadata.BeatmapID + " " + t.metadata.Version; }).join(", "));
    return;
  }
  // prevent launching multiple times
  if (window.app) return;
  // the skin's menuhit (scripts/skinsounds.js), as osu! starting a map
  if (typeof window.playSkinSound === "function") window.playSkinSound("menuhit");
  // remember sets confirmed to ship a video (drives the VIDEO badge)
  try {
    if (typeof recordKnownVideo === "function" && osu && osu.tracks) {
      for (let i = 0; i < osu.tracks.length; ++i) {
        const tr = osu.tracks[i];
        if (tr && tr.video && tr.video.filename) {
          recordKnownVideo(tr.metadata && tr.metadata.BeatmapSetID);
        }
      }
    }
  } catch (e) { console.debug("video badge not recorded:", e); }
  // update game settings (before init: they pick the canvas resolution)
  if (window.gamesettings) {
    const gs = window.gamesettings;
    gs.refresh();
    if (opts && typeof opts.mods === "string" && typeof loadRecordedModsToGame === "function") {
      loadRecordedModsToGame(opts.mods); // scripts/settings.js
    } else {
      gs.loadToGame();
    }
  }
  // launch PIXI app (v8: options move to async init; force WebGL since
  // custom shaders target it)
  let viewportHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  // Pixi ships the prepare system (uploads textures ahead of their first
  // draw: playback.js) but leaves it to be registered.
  if (PIXI.PrepareSystem && !prepareRegistered) {
    try { PIXI.extensions.add(PIXI.PrepareSystem); } catch (e) { console.debug("PIXI PrepareSystem not added (textures upload when first drawn then):", e); }
    prepareRegistered = true;
  }
  let app = (window.app = new PIXI.Application());
  // Low-latency rendering (Settings > Display, experimental): Pixi has no
  // option for the "desynchronized" context hint, so make the context
  // here with the attributes Pixi would ask for (opaque background, no
  // MSAA), plus a kept drawing buffer for makeFramePresenter. A browser
  // that declines the hint gets Pixi's own context back: the kept buffer
  // and the offscreen pass would only cost time there. Whether the hint
  // was honored shows in the performance report.
  let ownContext = {};
  let presentFrame = null;
  if (game.lowLatency) {
    try {
      const canvas = document.createElement("canvas");
      const attrs = {
        alpha: false, premultipliedAlpha: true, antialias: false, stencil: true,
        preserveDrawingBuffer: true, powerPreference: "high-performance", desynchronized: true,
      };
      const gl = canvas.getContext("webgl2", attrs) || canvas.getContext("webgl", attrs);
      const got = gl && gl.getContextAttributes();
      if (got && got.desynchronized) ownContext = { canvas: canvas, context: gl };
      else if (gl) {
        const lose = gl.getExtension("WEBGL_lose_context");
        if (lose) lose.loseContext();
      }
    } catch (e) { ownContext = {}; }
  }
  try {
    await app.init({
      ...ownContext,
      width: window.innerWidth,
      height: viewportHeight,
      resolution: renderResolution(),
      autoDensity: true,
      backgroundColor: 0x111111,
      // WebGL only, which is what a list says: with a plain 'webgl' Pixi
      // goes on to WebGPU and then to a 2D canvas. The slider shaders are
      // GLSL only, and on the canvas the first frames threw.
      preference: ['webgl'],
      // The game loop below renders game.stage itself. With the default
      // autoStart the app's own ticker also rendered (and cleared) the
      // empty app.stage every frame: a second full-screen pass for nothing.
      autoStart: false,
      // Left unset, Pixi hands the browser antialias: undefined, which
      // WebGL reads as its default (true): a multisampled backbuffer that
      // is resolved every frame. Nothing here needs it: there are no
      // Graphics, sprite edges come from texture alpha and slider edges
      // from the analytic coverage pass.
      antialias: false,
      // Prefer the discrete GPU on dual-GPU laptops.
      powerPreference: 'high-performance',
      // No texture collection: by default Pixi unloads a texture not drawn
      // for a minute and uploads it again at its next draw, a hitch in the
      // middle of a map (the spinner, a miss). This renderer lives for one
      // play and frees everything when it ends.
      gcActive: false,
    });
    try { app.ticker.stop(); } catch (e) { console.debug("ticker not stopped:", e); }
    if (ownContext.context) presentFrame = makeFramePresenter(app.renderer);
  } catch (e) {
    console.error("WebGL init failed:", e);
    window.app = null;
    try {
      if (typeof showErrorToast === "function") showErrorToast("Could not start WebGL: gameplay is disabled on this device/browser.");
      else alert("Could not start WebGL on this device.");
    } catch (err) { console.debug("WebGL failure not shown:", err); }
    return;
  }

  // Add a resize listener to update the canvas dimensions dynamically
  // (removed again on quit: each launch used to add one more)
  const resizeTarget = window.visualViewport || window;
  const resizeHandler = () => {
    if (app && app.renderer && window.app === app) {
      let vpHeight = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
      app.renderer.resize(window.innerWidth, vpHeight);
    }
  };
  resizeTarget.addEventListener("resize", resizeHandler);

  // Optional frame-time HUD (Settings > Display > Show FPS): average FPS
  // and the worst frame interval of the last half second.
  let fpsHud = null;
  if (game.showFps) {
    try {
      fpsHud = document.createElement("div");
      fpsHud.id = "fps-hud";
      fpsHud.style.cssText = "position:fixed;right:6px;bottom:4px;z-index:1000;pointer-events:none;" +
        "font:12px/1.3 monospace;color:#fff;background:rgba(0,0,0,.55);padding:2px 6px;border-radius:3px;white-space:pre";
      document.body.appendChild(fpsHud);
    } catch (e) { fpsHud = null; }
  }
  let fpsLastT = 0, fpsFrames = 0, fpsWorst = 0, fpsWindowStart = 0, fpsWork = 0;
  function updateFpsHud(timestamp, workMs) {
    if (!fpsHud) return;
    if (fpsLastT) {
      const dt = timestamp - fpsLastT;
      if (dt > fpsWorst) fpsWorst = dt;
    } else {
      fpsWindowStart = timestamp;
    }
    fpsLastT = timestamp;
    fpsFrames++;
    fpsWork += workMs;
    const span = timestamp - fpsWindowStart;
    if (span >= 500) {
      const fps = (fpsFrames - 1) * 1000 / span;
      fpsHud.textContent = fps.toFixed(0) + " fps  worst " + fpsWorst.toFixed(1) +
        " ms  cpu " + (fpsWork / fpsFrames).toFixed(2) + " ms";
      fpsFrames = 1;
      fpsWorst = 0;
      fpsWork = 0;
      fpsWindowStart = timestamp;
    }
  }

  // remember where the page is scrolled to (the window scrolls; <body> did)
  let scrollTop = Math.max(window.scrollY || 0, document.body.scrollTop || 0);
  // block the browser's own gestures in game (removed again on quit): the
  // right-click or long-press menu, selecting, a double tap, Safari's
  // pinch (gesture*). CSS (body.gaming) keeps scrolling, pull-to-refresh
  // and zooming off wherever a finger lands.
  const GESTURES = ["contextmenu", "selectstart", "dblclick", "gesturestart", "gesturechange", "gestureend"];
  let contextmenuHandler = function (e) {
    const t = e.target && e.target.nodeType === 1 ? e.target : e.target && e.target.parentElement;
    // a text box (settings opened from the pause menu) keeps its own
    if (t && t.closest && t.closest("input, textarea, [contenteditable]")) return;
    e.preventDefault();
    return false;
  };
  GESTURES.forEach(function (type) { document.addEventListener(type, contextmenuHandler, { passive: false }); });
  document.body.classList.add("gaming");
  clearGameStage(game.stage);

  // load cursor. With the hardware cursor it is only drawn while the
  // pointer is locked (high precision mouse): the browser hides the
  // system cursor then. A phone or tablet has no system cursor: the game
  // draws it, under the finger aiming, as osu!droid does.
  const touchFirst = isHandheld();
  const lockedCursorOnly = game.showhwmouse && !game.autoplay && !touchFirst;
  // a bundled osu! skin's cursor (scripts/skin.js), else WebOsu's
  const skinCursor = window.SkinStable && window.SkinStable.textures["cursor.png"];
  if (!game.showhwmouse || game.autoplay || touchFirst || (game.highPrecisionMouse && !game.autopilot)) {
    game.cursor = new PIXI.Sprite(skinCursor || Skin["cursor.png"]);
    game.cursor.anchor.x = game.cursor.anchor.y = 0.5;
    game.cursor.scale.x = game.cursor.scale.y = 0.3 * game.cursorSize;
    game.cursor._baseScale = 0.3 * game.cursorSize;
    game.stage.addChild(game.cursor);
  }

  // Cursor trail (desktop osu! fades small dots behind the cursor):
  // pooled sprites fed from a procedural soft-dot texture, driven off
  // game.mouseX/Y so it works with sprite, hardware and autoplay cursors.
  game.trail = [];
  game.trailCursor = 0;
  game.trailLastX = -1e9;
  game.trailLastY = -1e9;
  game.trailLastT = 0;
  // set when the cursor jumps without moving (its first position in a
  // play): the next frame draws no trail across the jump
  game.trailSnap = false;
  game.trailHidden = false; // while fingers draw their own (touch play)
  game.cursorPulse = 0;
  // The trail's dots sit in one layer kept just under the cursor, above
  // the playfield and the HUD, as in osu!.
  game.trailLayer = new PIXI.Container();
  game.trailLayer.eventMode = 'none';
  game.stage.addChild(game.trailLayer);
  // A bundled osu! skin's trail (cursortrail) is drawn as osu! draws it:
  // with a cursormiddle, one long line of dots every fifth of a dot's
  // width, each fading over 500 ms (additive); without, a dot each frame
  // (60 a second) fading over 150 ms.
  game.skinTrail = null;
  const skinTrailTex = window.SkinStable && window.SkinStable.cursorTrail;
    if (game.cursorTrail === false) {
      game.trail = [];
    } else if (skinTrailTex) try {
      const long = !!window.SkinStable.cursorTrailLong;
      game.skinTrail = { long, fade: long ? 500 : 150, carry: 0, lastT: 0 };
      game.trailTex = skinTrailTex;
      for (let i = 0; i < (long ? 1024 : 24); ++i) {
        const p = new PIXI.Sprite(skinTrailTex);
        p.anchor.set(0.5);
        p.alpha = 0;
        p.x = p.y = -1e4;
        p.active = false;
        if (long) p.blendMode = 'add';
        p.born = -1e9;
        game.trailLayer.addChild(p);
        game.trail.push(p);
      }
    } catch (e) { game.trail = []; game.skinTrail = null; }
    else try {
      if (typeof window.makeTrailData === "function") {
        const td = window.makeTrailData();
        game.trailTex = new PIXI.Texture({
          source: new PIXI.BufferImageSource({ resource: td.data, width: td.width, height: td.height, alphaMode: 'premultiplied-alpha' }),
        });
        for (let i = 0; i < 20; ++i) {
          const p = new PIXI.Sprite(game.trailTex);
          p.anchor.set(0.5);
          // Dots stay "visible" for good: toggling visible/renderable
          // makes Pixi rebuild the whole render list, and the trail
          // spawned/expired a dot nearly every frame while moving.
          // Inactive dots sit off screen at alpha 0 instead.
          p.alpha = 0;
          p.x = p.y = -1e4;
          p.active = false;
          p.blendMode = 'add';
          p.born = -1e9;
          game.trailLayer.addChild(p);
          game.trail.push(p);
        }
      }
    } catch (e) { game.trail = []; }

  // switch page to game view
  if (game.autofullscreen && !fullscreenNow() && fullscreenApi()) {
    enterFullscreen().catch(function (e) { console.debug("fullscreen not entered (no tap to allow it):", e); });
  }
  openHandheld();
  // A text box that kept focus (e.g. search) would keep receiving the
  // game keys, and with a Chinese/Japanese input method they turn into
  // composition (keyCode 229) instead of Z/X presses.
  try {
    const ae = document.activeElement;
    if (ae && ae !== document.body && typeof ae.blur === "function") ae.blur();
  } catch (e) { console.debug("focus not cleared:", e); }
  let pGameArea = document.getElementById("game-area");
  var pMainPage = document.getElementById("main-page");
  var pNav = document.getElementById("main-nav");
  pGameArea.appendChild(app.view);
  // rasterize the skin cursor at the chosen size so the hardware cursor
  // honors cursorSize continuously (the old 3-bucket .cur files are only
  // a fallback when the image can't load)
  function setHardwareCursorFallback() {
    if (game.cursorSize < 0.65) pGameArea.classList.add("showhwmousetiny");
    else if (game.cursorSize < 0.95) pGameArea.classList.add("showhwmousesmall");
    else pGameArea.classList.add("showhwmousemedium");
  }
  // The hardware cursor at the size the game draws its own (cursor.png,
  // 250 units at 0.3 x cursorSize: 75 x cursorSize CSS pixels), drawn at
  // device pixels. A plain url() cursor counts each image pixel as a CSS
  // pixel and the browser scales it up by the device pixel ratio (blurry,
  // and 2.5x too big at 250%); image-set() says the image's resolution,
  // and the hotspot is then in CSS pixels. Browsers take cursors up to
  // 128 CSS pixels.
  function setHardwareCursor() {
    try {
      const css = Math.max(16, Math.min(128, 75 * game.cursorSize));
      const dpr = Math.max(1, Math.min(4, window.devicePixelRatio || 1));
      const img = new Image();
      img.onload = function () {
        try {
          const draw = function (px) {
            const c = document.createElement("canvas");
            c.width = c.height = px;
            const g = c.getContext("2d");
            g.imageSmoothingEnabled = true;
            g.imageSmoothingQuality = "high";
            g.drawImage(img, 0, 0, px, px);
            return c.toDataURL();
          };
          const hot = Math.round(css / 2 * 100) / 100;
          const sharp = draw(Math.round(css * dpr));
          const style = pGameArea.style;
          style.cursor = "";
          for (const set of ["image-set", "-webkit-image-set"]) {
            style.cursor = `${set}(url("${sharp}") ${dpr}x) ${hot} ${hot}, crosshair`;
            if (style.cursor) return;
          }
          const size = Math.round(css);
          style.cursor = `url("${draw(size)}") ${Math.floor(size / 2)} ${Math.floor(size / 2)}, crosshair`;
        } catch (e) { setHardwareCursorFallback(); }
      };
      img.onerror = setHardwareCursorFallback;
      img.src = (window.SkinStable && window.SkinStable.cursorUrl) || "sprites/cursor.png";
    } catch (e) { setHardwareCursorFallback(); }
  }
  if (game.autoplay || game.autopilot) {
    pGameArea.classList.remove("shownomouse");
    pGameArea.classList.remove("showhwmousemedium");
    pGameArea.classList.remove("showhwmousesmall");
    pGameArea.classList.remove("showhwmousetiny");
  } else if (game.showhwmouse) {
    pGameArea.classList.remove("shownomouse");
    setHardwareCursor();
  } else {
    pGameArea.classList.add("shownomouse");
    pGameArea.classList.remove("showhwmousemedium");
    pGameArea.classList.remove("showhwmousesmall");
    pGameArea.classList.remove("showhwmousetiny");
  }
  pMainPage.setAttribute("hidden", "");
  pNav.setAttribute("style", "display: none");
  pGameArea.removeAttribute("hidden");

  var gameLoop;
  // frame timings for Settings > Display > Performance report
  var perfSession = null;
  // set quit callback
  window.quitGame = function () {
    if (!window.app) return; // already quit / never launched
    // Quit from the pause menu destroys the play first; the error paths
    // (a map that fails to load, osu.js) come straight here.
    try { if (playback && !playback.destroyed) playback.destroy(); } catch (e) { console.error(e); }
    try {
      if (perfSession) perfSession.end(window.perfReport.endInfo(playback));
    } catch (e) { console.debug("performance session not ended:", e); }
    perfSession = null;
    try { pGameArea.style.cursor = ""; } catch (e) { console.debug("cursor not reset:", e); }
    // Hard-stop any gameplay audio and preview <audio> elements so
    // quitting without reload never leaves sound playing/desynced.
    try {
      if (window.playback && window.playback.osu && window.playback.osu.audio) {
        var a = window.playback.osu.audio;
        if (typeof a.dispose === "function") a.dispose();
        else if (typeof a.stop === "function") a.stop();
        else if (typeof a.pause === "function") a.pause();
      }
    } catch (e) { console.debug("song not stopped:", e); }
    try {
      let audios = document.getElementsByTagName("audio");
      // live collection: copy first
      let list = Array.prototype.slice.call(audios);
      for (let i = 0; i < list.length; ++i) {
        try {
          if (list[i].softstop) list[i].softstop();
          else { try { list[i].pause(); } catch (e) { console.debug("media element not paused:", e); } try { list[i].remove(); } catch (e) { console.debug("media element not removed:", e); } }
        } catch (e) { console.debug("media element not stopped:", e); }
      }
    } catch (e) { console.debug("media elements not stopped:", e); }
    try {
      if (contextmenuHandler) GESTURES.forEach(function (type) { document.removeEventListener(type, contextmenuHandler, { passive: false }); });
    } catch (e) { console.debug("gesture handlers not removed:", e); }
    // this shouldn't be called before playback is cleaned up
    // restore webpage state
    pGameArea.setAttribute("hidden", "");
    pMainPage.removeAttribute("hidden");
    pNav.removeAttribute("style");
    document.body.classList.remove("gaming");
    closeHandheld();
    // restore page scroll position
    document.body.scrollTop = scrollTop;
    window.scrollTo(0, scrollTop);
    // TODO application level clean up
    if (game.cursor) {
      game.stage.removeChild(game.cursor);
      game.cursor.destroy();
      game.cursor = null;
    }
    clearGameStage(game.stage); // the trail layer and anything else left
    // then the trail's own texture (a skin's is kept for the next play)
    if (game.trailTex && !game.skinTrail) {
      try { game.trailTex.destroy(true); } catch (e) { console.debug("cursor trail texture not destroyed:", e); }
    }
    game.trail = [];
    game.trailTex = null;
    game.skinTrail = null;
    game.trailLayer = null;
    try { resizeTarget.removeEventListener("resize", resizeHandler); } catch (e) { console.debug("resize handler not removed:", e); }
    try { if (fpsHud && fpsHud.parentNode) fpsHud.parentNode.removeChild(fpsHud); } catch (e) { console.debug("FPS display not removed:", e); }
    fpsHud = null;
    try { if (typeof window.flushSliderTexturePool === "function") window.flushSliderTexturePool(); } catch (e) { console.debug("slider texture pool not flushed:", e); }
    if (presentFrame) { presentFrame.destroy(); presentFrame = null; }
    window.app.destroy(true, { children: true, texture: false });
    window.app = null;
    if (window.playback === playback) window.playback = null;
    gameLoop = null;
    window.cancelAnimationFrame(window.animationRequestID);
  };

  // load playback
  var playback;
  try {
    playback = new Playback(window.game, osu, osu.tracks[trackid]);
  } catch (e) {
    console.error("playback init failed:", e);
    try {
      if (typeof showErrorToast === "function") showErrorToast("Could not start this difficulty (" + (e && e.message ? e.message : "empty track") + ").");
      else alert("Could not start this difficulty.");
    } catch (err) { console.debug("start failure not shown:", err); }
    try { if (window.quitGame) window.quitGame(); } catch (err) { console.debug("quitting after the failed start failed:", err); }
    return;
  }
  game.scene = playback;
  // a retry makes a new Playback (playback.js): the loop, the performance
  // report and Quit follow it
  playback.onretry = function (next) { playback = next; };
  playback.onload = function () {
    // stop beatmap preview
    let audios = document.getElementsByTagName("audio");
    for (let i = 0; i < audios.length; ++i) audios[i].softstop();
  };
  if (playback.load() === false) return; // audio missing: already toasted + cleaned up
  try {
    if (window.perfReport) perfSession = window.perfReport.begin(app, game, osu.tracks[trackid], playback);
  } catch (e) { perfSession = null; }

  // start main loop
  gameLoop = function (timestamp) {
    const workStart = performance.now();
    pauseUpright(playback);
    if (game.scene) {
      game.scene.render(timestamp);
    }
    // touch play draws a cursor and a trail under every finger instead,
    // none of them the main one (playerActions.js, touchmarks.js)
    const byFingers = !!playback.touchCursors;
    if (game.cursor) {
      const show = byFingers ? false
        : lockedCursorOnly ? !!(playback.mouseLock && playback.mouseLock.locked) : true;
      if (game.cursor.visible !== show) game.cursor.visible = show;
    }
    if (game.cursor) {
      // Handle cursor
      game.cursor.x = (game.mouseX / 512) * gfx.width + gfx.xoffset;
      game.cursor.y = (game.mouseY / 384) * gfx.height + gfx.yoffset;
      // Click pulse (desktop cursor grows while held); gateable in
      // settings, always eases back so a stuck button can't wedge it big.
      // Inflate ramps softly (~140ms) instead of popping; deflate keeps
      // its snappier ~180ms ease.
      const dtPulse = Math.min(100, Math.max(0, timestamp - (game.cursorLastT || timestamp)));
      game.cursorLastT = timestamp;
      if (game.cursorPulseEnabled === false) game.cursorPulse = 0;
      else if (game.down) game.cursorPulse = Math.min(1, (game.cursorPulse || 0) + dtPulse / 140);
      else game.cursorPulse = Math.max(0, (game.cursorPulse || 0) - dtPulse / 180);
      // and a pop at each touch press (playerActions.js, touchmarks.js)
      const kick = playback.touchKick ? playback.touchKick(timestamp) : 1;
      const cs = (game.cursor._baseScale || 0.3 * game.cursorSize) * (1 + 0.3 * game.cursorPulse) * kick;
      game.cursor.scale.x = game.cursor.scale.y = cs;
      game.cursor.bringToFront(); // no-op while it already is on top
    }
    if (playback.paintTouches) playback.paintTouches(timestamp);
    if (game.trailLayer) {
      // just under the cursor (or on top without one); moved only when a
      // layer was added above it
      const kids = game.stage.children;
      const below = game.cursor && game.cursor.parent === game.stage ? 1 : 0;
      if (kids[kids.length - 1 - below] !== game.trailLayer) {
        game.stage.removeChild(game.trailLayer);
        game.stage.addChildAt(game.trailLayer, game.stage.children.length - below);
      }
    }
    if (byFingers && game.trail && !game.trailHidden) {
      // the fingers have their own: let the cursor's go, and draw no line
      // from where it was when it comes back
      for (const p of game.trail) {
        p.active = false;
        p.alpha = 0;
        p.x = p.y = -1e4;
      }
      game.trailHidden = true;
      game.trailSnap = true;
    }
    if (!byFingers) game.trailHidden = false;
    if (!byFingers && game.trail && game.trail.length && game.trailTex) {
      // Trail follows the mapped mouse even with a hardware cursor
      const tx = (game.mouseX / 512) * gfx.width + gfx.xoffset;
      const ty = (game.mouseY / 384) * gfx.height + gfx.yoffset;
      // Dots fade by the time since each was laid, so none outlasts its
      // fade however unevenly frames come.
      const now = timestamp;
      const gap = game.trailLastT ? Math.max(0, now - game.trailLastT) : 0;
      game.trailLastT = now;
      // No line across a jump that was no movement: the first frame (no
      // one has moved the mouse yet; the default position is not where
      // the pointer is), the pointer's first position in a play, or a
      // stalled frame (a slow load, the tab hidden), where the straight
      // line between the two positions is not the way the cursor went.
      const st = game.skinTrail;
      if (game.trailLastX < -1e8 || game.trailSnap || gap > 100) {
        game.trailLastX = tx;
        game.trailLastY = ty;
        game.trailSnap = false;
        if (st) st.carry = 0;
      }
      const moved = Math.hypot(tx - game.trailLastX, ty - game.trailLastY);
      if (st) {
        // as big as the cursor draws the skin's pixels
        const scale = game.cursor ? (game.cursor._baseScale || 0.3 * game.cursorSize) : 0.3 * game.cursorSize;
        const place = (x, y, born) => {
          const p = game.trail[game.trailCursor % game.trail.length];
          game.trailCursor++;
          p.x = x;
          p.y = y;
          p.born = born;
          p.active = true;
          p.scale.x = p.scale.y = scale;
        };
        if (st.long) {
          // dots along the way since the last frame, the older ones
          // already that much faded
          const step = Math.max(0.75, game.trailTex.width * scale / 2.5);
          if (moved > 0) {
            let d = step - st.carry;
            for (; d <= moved; d += step) {
              const f = d / moved;
              place(game.trailLastX + (tx - game.trailLastX) * f, game.trailLastY + (ty - game.trailLastY) * f, now - (1 - f) * gap);
            }
            st.carry = moved - (d - step);
          }
          game.trailLastX = tx;
          game.trailLastY = ty;
        } else if (now - st.lastT >= 1000 / 60) {
          st.lastT = now;
          place(tx, ty, now);
          game.trailLastX = tx;
          game.trailLastY = ty;
        }
        for (const p of game.trail) {
          if (!p.active) continue;
          const u = (now - p.born) / st.fade;
          if (u >= 1) {
            p.active = false;
            p.alpha = 0;
            p.x = p.y = -1e4;
            continue;
          }
          p.alpha = 1 - u;
        }
      } else {
      // Small additive glow dots, throttled so slow moves don't pile
      // into a blob: discrete fading sparks like desktop osu!.
      if (moved > 4 && gap > 10) {
        const p = game.trail[game.trailCursor % game.trail.length];
        game.trailCursor++;
        p.x = tx;
        p.y = ty;
        p.born = now;
        p.peak = game.down ? 0.7 : 0.55;
        p.active = true;
        game.trailLastX = tx;
        game.trailLastY = ty;
      }
      const base = 0.38 * game.cursorSize;
      for (const p of game.trail) {
        if (!p.active) continue;
        const u = (now - p.born) / 240;
        if (u >= 1) {
          p.active = false;
          p.alpha = 0;
          p.x = p.y = -1e4;
          continue;
        }
        p.alpha = (p.peak || 0.55) * (1 - u);
        p.scale.x = p.scale.y = base * (1 - 0.55 * u);
      }
      }
    }
    const drawStart = performance.now();
    if (presentFrame) presentFrame(game.stage);
    else app.renderer.render(game.stage);
    const workEnd = performance.now();
    if (fpsHud) updateFpsHud(timestamp, workEnd - workStart);
    if (perfSession) {
      perfSession.frame(timestamp, drawStart - workStart, workEnd - drawStart,
        playback.audioReady && !game.paused && !playback.ended);
    }
    if (gameLoop) window.animationRequestID = window.requestAnimationFrame(gameLoop);
  };
  window.animationRequestID = window.requestAnimationFrame(gameLoop);
}

function launchGame(osublob, beatmapid, version, opts) {
  // phones: fullscreen and sideways now, while the tap that started the
  // map still allows it
  if (!window.app && isHandheld() && !handheld.open) goSideways();
  // unzip osz & parse beatmap
  let fs = new zip.fs.FS();
  fs.root.importBlob(
    osublob,
    function () {
      let osu = new Osu(fs.root);
      osu.ondecoded = function () {
        launchOSU(osu, beatmapid, version, opts);
      };
      osu.onerror = function () {
        console.error("osu parse error");
      };
      osu.load();
    },
    function (err) {
      console.error("unzip failed");
    }
  );
}
