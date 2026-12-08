// Player input handling (ES module). Reads globals playback/game/gfx at event time.
import * as PIXI from './lib/pixi.mjs';
import { MouseLock, browserLockEnv } from './mouselock.js';
import { TouchInput } from './touchinput.js';
import { TouchMarks } from './touchmarks.js';
import { HitButtons, KEY, MOUSE, TOUCH } from './hitbuttons.js';
import { ReleaseGuess } from './releaseguess.js';
  // Song time (ms) of an input. With the event, the time the browser
  // stamped on it: the input is judged by when it happened, not by when
  // the event loop got to it (up to a frame or more later under load).
  // Falls back to "now" when the stamp is unusable.
  var clickTimeOf = function (e) {
    var audio = playback.osu.audio;
    if (e && typeof e.timeStamp === "number" && e.timeStamp > 0 &&
        typeof audio.getPositionAt === "function") {
      var t = audio.getPositionAt(e.timeStamp);
      if (isFinite(t)) return t * 1000;
    }
    return audio.getPosition() * 1000;
  };

  // A press, judged at one or more places (osu! pixels): the earliest
  // object that can be hit now under any of them (touch play judges at
  // every finger down, as osu!droid; the mouse and keys at the cursor).
  // cursorAt: which place is the cursor, whose movement predicts a near
  // miss (-1: none). Returns the place that hit, or -1.
  var judgeAt = function (e, places, cursorAt) {
    // Ignore clicks while paused or after game end (pause-menu exploit),
    // and while audio is missing (broken load aborts before it exists).
    if (!playback || !playback.osu || !playback.osu.audio) return -1;
    if (playback.game.paused || playback.ended) return -1;
    var upcoming = playback.upcomingHits;
    var time = clickTimeOf(e);
    var tests = places.map(function (p) { return inUpcoming({ x: p.x, y: p.y, time: time }); });
    var hit = null, by = -1;
    for (var i = 0; i < upcoming.length && !hit; ++i) {
      for (var j = 0; j < tests.length; ++j) {
        if (tests[j](upcoming[i])) { hit = upcoming[i]; by = j; break; }
      }
    }
    if (!hit && cursorAt >= 0 && game.mouse) {
      // if not hit with traditional (lagged) cursor position,
      // try predicted position with more tolerance
      let res = game.mouse(new Date().getTime());
      res.time = time;
      hit = upcoming.find(inUpcoming_grace(res));
      if (hit) by = cursorAt;
    }
    if (hit) {
      if (hit.type == "circle" || hit.type == "slider") {
        let points = 50;
        let diff = time - hit.time;
        if (Math.abs(diff) < playback.GoodTime) points = 100;
        if (Math.abs(diff) < playback.GreatTime) points = 300;
        playback.hitSuccess(hit, points, time);
      }
    }
    return by;
  };
  var checkClickdown = function checkClickdown(e) {
    judgeAt(e, [{ x: playback.game.mouseX, y: playback.game.mouseY }], 0);
  };

  // The head judgement already resolved (a miss) while the input was
  // still queued: a time-stamped click must not judge it a second time.
  var headJudged = function (hit) {
    var j = hit.judgements && hit.judgements[0];
    return !!(j && j.points >= 0);
  };

  var inUpcoming = function (click) {
    return function (hit) {
      var dx = click.x - hit.x;
      var dy = click.y - hit.y;
      return (
        hit.score < 0 && !headJudged(hit) &&
        dx * dx + dy * dy < playback.circleRadius * playback.circleRadius &&
        Math.abs(click.time - hit.time) < playback.MehTime
      );
    };
  };
  var inUpcoming_grace = function (predict) {
    return function (hit) {
      var dx = predict.x - hit.x;
      var dy = predict.y - hit.y;
      var r = predict.r + playback.circleRadius;
      let result =
        hit.score < 0 && !headJudged(hit) &&
        dx * dx + dy * dy < r * r &&
        Math.abs(predict.time - hit.time) < playback.MehTime;
      if (result) console.log("grace hit");
      return result;
    };
  };

  // told once a visit: the system took three fingers (playerActions)
  var threeFingersSaid = false;
  // which hit keys lose their releases, and how this system auto-repeats:
  // kept for the visit (releaseguess.js)
  var releaseGuess = new ReleaseGuess();

  var playerActions = function (playback) {
    // the hit buttons and what holds them (hitbuttons.js): the only place
    // that sets game.K1down ... and game.down
    var buttons = playback.buttons = new HitButtons(playback.game);
    playback.auto = {
      currentObject: null,
      curid: 0,
      lastx: playback.game.mouseX,
      lasty: playback.game.mouseY,
      lasttime: 0,
    };
    // what runs every frame, set for every map: the game object outlives
    // the map, and a map played with Autoplay must not leave its updater
    // running in the next one
    if (playback.autoplay) {
      playback.game.updatePlayerActions = autoMod;
    } else if (playback.relax) {
      playback.game.updatePlayerActions = relaxMod;
    } else if (playback.autopilot) {
      playback.game.updatePlayerActions = function (time) { autopilotMod(time); letGoOfQuietKeys(); };
    } else {
      playback.game.updatePlayerActions = letGoOfQuietKeys;
    }

    function relaxMod(time) {
      buttons.setAuto(true); // again after a pause let go
      let cur = playback.hits[playback.auto.curid];
      if (!cur) return;
      playback.ensurePopulated(playback.auto.curid); // judgements are created lazily
      let finalTime = cur.judgements[cur.judgements.length - 1].finalTime;
      if (cur.score < 0) {
        if (time >= finalTime) {
          playback.auto.curid++;
        } else if (cur.time <= time) {
          if (playback.keyCounter && playback.auto.countedId !== playback.auto.curid) {
            playback.auto.countedId = playback.auto.curid;
            playback.keyCounter.autoPress();
          }
          checkClickdown();
        }
      } else {
        playback.auto.curid++;
      }
    }

    function autopilotMod(time) {
      const spinRadius = 60;
      let cur = playback.hits[playback.auto.curid];
      if (!cur) return;
      playback.ensurePopulated(playback.auto.curid); // judgements are created lazily
      let finalTime = cur.judgements[cur.judgements.length - 1].finalTime;
      let finalScore = cur.judgements[cur.judgements.length - 1].points;

      if (finalScore < 0) {
        if (time >= finalTime) {
          //current obj time out, save status and go to next obj
          playback.auto.curid++;
          playback.auto.lasttime = finalTime;
          playback.auto.lastx = playback.game.mouseX;
          playback.auto.lasty = playback.game.mouseY;
        } else if (cur.type != "circle" && time > cur.time) {
          //moving the cursor on slider or spin
          if (cur.type == "slider") {
            // follow slider ball
            playback.game.mouseX = cur.ball.x || cur.x;
            playback.game.mouseY = cur.ball.y || cur.y;
          } else {
            // spin
            let currentAngle = Math.atan2(
              playback.game.mouseY - cur.y,
              playback.game.mouseX - cur.x
            );
            currentAngle += 0.8;
            playback.game.mouseY = cur.y + spinRadius * Math.sin(currentAngle);
            playback.game.mouseX = cur.x + spinRadius * Math.cos(currentAngle);
          }
        } else {
          //moving the cursor to next obj
          let targX = cur.x;
          let targY = cur.y;
          if (cur.type == "spinner") targY -= spinRadius;
          let t =
            (time - playback.auto.lasttime) /
            Math.max(0, cur.time - playback.auto.lasttime);
          t = Math.max(0, Math.min(1, t));
          t = 0.5 - Math.sin((Math.pow(1 - t, 3) - 0.5) * Math.PI) / 2; // easing
          playback.game.mouseX = t * targX + (1 - t) * playback.auto.lastx;
          playback.game.mouseY = t * targY + (1 - t) * playback.auto.lasty;
        }
      } else {
        //current obj finish, save status and go to next obj
        playback.auto.curid++;
        playback.auto.lasttime = time;
        playback.auto.lastx = playback.game.mouseX;
        playback.auto.lasty = playback.game.mouseY;
      }
    }

    function autoMod(time) {
      const spinRadius = 60;
      let cur = playback.auto.currentObject;
      // auto move cursor
      if (buttons.auto && cur) {
        // already on an object
        if (cur.type == "circle" || time > cur.endTime) {
          // release cursor
          buttons.setAuto(false);
          playback.auto.currentObject = null;
          playback.auto.lasttime = time;
          playback.auto.lastx = playback.game.mouseX;
          playback.auto.lasty = playback.game.mouseY;
        } else if (cur.type == "slider") {
          // follow slider ball
          playback.game.mouseX = cur.ball.x || cur.x;
          playback.game.mouseY = cur.ball.y || cur.y;
        } else {
          // spin
          let currentAngle = Math.atan2(
            playback.game.mouseY - cur.y,
            playback.game.mouseX - cur.x
          );
          currentAngle += 0.8;
          playback.game.mouseY = cur.y + spinRadius * Math.sin(currentAngle);
          playback.game.mouseX = cur.x + spinRadius * Math.cos(currentAngle);
        }
      }
      // looking for next target
      cur = playback.auto.currentObject;
      while (
        playback.auto.curid < playback.hits.length &&
        playback.hits[playback.auto.curid].time < time
      ) {
        if (playback.hits[playback.auto.curid].score < 0) {
          playback.game.mouseX = playback.hits[playback.auto.curid].x;
          playback.game.mouseY = playback.hits[playback.auto.curid].y;
          if (playback.hits[playback.auto.curid].type == "spinner")
            playback.game.mouseY -= spinRadius;
          if (!buttons.auto && playback.keyCounter) playback.keyCounter.autoPress();
          buttons.setAuto(true);
          checkClickdown();
        }
        ++playback.auto.curid;
      }
      if (!cur && playback.auto.curid < playback.hits.length) {
        playback.ensurePopulated(playback.auto.curid);
        cur = playback.hits[playback.auto.curid];
        playback.auto.currentObject = cur;
      }
      if (!cur || cur.time > time + playback.approachTime) {
        // no object to click, just rest
        playback.auto.lasttime = time;
        return;
      }
      if (!buttons.auto) {
        // move toward the object
        let targX = cur.x;
        let targY = cur.y;
        if (cur.type == "spinner") targY -= spinRadius;
        let t =
          (time - playback.auto.lasttime) / (cur.time - playback.auto.lasttime);
        t = Math.max(0, Math.min(1, t));
        t = 0.5 - Math.sin((Math.pow(1 - t, 1.5) - 0.5) * Math.PI) / 2; // easing
        playback.game.mouseX = t * targX + (1 - t) * playback.auto.lastx;
        playback.game.mouseY = t * targY + (1 - t) * playback.auto.lasty;

        let diff = time - cur.time;
        if (diff > -8) {
          // click the object
          if (playback.keyCounter) playback.keyCounter.autoPress();
          buttons.setAuto(true);
          checkClickdown();
        }
      }
    }

    // High precision mouse (mouselock.js): the pointer locked to the game
    // and the cursor moved by the mouse's raw movement times the
    // sensitivity. Only while the player aims (not Autoplay / Autopilot).
    var lock = null;
    if (playback.game.highPrecisionMouse && !playback.autoplay && !playback.autopilot) {
      var app = window.app;
      var canvas = app && (app.canvas || app.view);
      if (MouseLock.supported(canvas)) {
        lock = new MouseLock(canvas, browserLockEnv(), {
          sensitivity: playback.game.mouseSensitivity,
          // Esc or another window took the pointer: pause, as osu! does
          onLost: function () {
            if (playback.audioReady && !playback.ended && typeof playback.pause === "function") playback.pause("mouse lock lost");
          },
        });
      }
    }
    playback.mouseLock = lock;
    // The lock needs a user gesture: any mouse press or key press (but Esc,
    // which never counts, or a shortcut) while it is wanted and not held.
    var lockGesture = function (e) {
      if (!lock || lock.locked || !lock.wanted) return;
      if (e.type === "keydown" && (e.keyCode === 27 || e.repeat || e.ctrlKey || e.metaKey || e.altKey)) return;
      lock.tryAcquire();
    };
    // While locked, real clicks can't reach the page: the skip button takes
    // a click at the virtual cursor.
    var overElement = function (el, x, y) {
      if (!el || typeof el.getBoundingClientRect !== "function" || el.hasAttribute("hidden")) return false;
      var r = el.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };

    var movehistory = [{ x: 512 / 2, y: 384 / 2, t: new Date().getTime() }];

    playback.game.mouse = function (t) {
      // realtime mouse position prediction algorithm
      let m = movehistory;
      let i = 0;
      while (i < m.length - 1 && m[0].t - m[i].t < 40 && t - m[i].t < 100)
        i += 1;
      let velocity =
        i == 0
          ? { x: 0, y: 0 }
          : {
              x: (m[0].x - m[i].x) / (m[0].t - m[i].t),
              y: (m[0].y - m[i].y) / (m[0].t - m[i].t),
            };
      let dt = Math.min(t - m[0].t + window.currentFrameInterval, 40);
      return {
        x: m[0].x + velocity.x * dt,
        y: m[0].y + velocity.y * dt,
        r:
          Math.hypot(velocity.x, velocity.y) *
          Math.max(t - m[0].t, window.currentFrameInterval),
      };
    };

    // Key counter (overlay/keycounter.js): 0 and 1 are the hit keys K1
    // and K2, 2 and 3 the mouse buttons M1 and M2 (touches press those).
    var countPress = function (index) {
      if (playback.keyCounter) playback.keyCounter.press(index);
    };
    // The pointer's first position replaces the middle of the playfield,
    // where the play put the cursor: no trail across that jump.
    var pointerSeen = false;
    // A release the page never saw (let go outside the window, swallowed
    // by another program) must not leave a button held for the rest of
    // the map: every mouse move carries the buttons really down.
    var dropUnheldButtons = function (e) {
      if (typeof e.buttons !== "number") return;
      if (!(e.buttons & 1)) buttons.release("M1", MOUSE);
      if (!(e.buttons & 2)) buttons.release("M2", MOUSE);
    };
    var mousemoveCallback = function (e) {
      // a real mouse (not one a touch made up): the game's cursor again
      if (playback.touchCursors && !(e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) && !handheld) {
        playback.touchCursors = false;
      }
      dropUnheldButtons(e);
      if (playback.autopilot) return;
      var x = e.clientX, y = e.clientY;
      if (lock) {
        // locked, events keep the position where the lock began
        if (lock.locked) {
          if (e.type === "mousemove") lock.move(e);
          x = lock.x;
          y = lock.y;
        } else lock.track(x, y);
      }
      playback.game.mouseX = ((x - gfx.xoffset) / gfx.width) * 512;
      playback.game.mouseY = ((y - gfx.yoffset) / gfx.height) * 384;
      if (!pointerSeen) {
        pointerSeen = true;
        playback.game.trailSnap = true;
      }
      movehistory.unshift({
        x: playback.game.mouseX,
        y: playback.game.mouseY,
        t: new Date().getTime(),
      });
      if (movehistory.length > 10) movehistory.pop();
    };
    var mousedownCallback = function (e) {
      if (playback.game.paused || playback.ended) return;
      if (lock && lock.locked && playback.skipShown && overElement(playback.skipButton, lock.x, lock.y)) {
        e.preventDefault();
        e.stopPropagation();
        playback.skipIntro();
        return;
      }
      mousemoveCallback(e);
      var b = e.button == 0 ? "M1" : e.button == 2 ? "M2" : null;
      if (!b) return;
      // held already (a finger holds it): the mouse holds it too, no hit
      if (!buttons.press(b, MOUSE)) return;
      countPress(b === "M1" ? 2 : 3);
      e.preventDefault();
      e.stopPropagation();
      checkClickdown(e);
    };
    var mouseupCallback = function (e) {
      mousemoveCallback(e);
      var b = e.button == 0 ? "M1" : e.button == 2 ? "M2" : null;
      if (!b) return;
      buttons.release(b, MOUSE);
      e.preventDefault();
      e.stopPropagation();
    };
    // Touch play (touchinput.js): every finger a cursor, as osu!droid.
    var touchCursor = function (x, y, jump) {
      var g = playback.game;
      g.mouseX = ((x - gfx.xoffset) / gfx.width) * 512;
      g.mouseY = ((y - gfx.yoffset) / gfx.height) * 384;
      if (jump) {
        // a finger landing elsewhere: no trail, and no speed for the
        // movement prediction (checkClickdown) across the jump
        g.trailSnap = true;
        movehistory.length = 0;
      }
      movehistory.unshift({ x: g.mouseX, y: g.mouseY, t: new Date().getTime() });
      if (movehistory.length > 10) movehistory.pop();
    };
    // A cursor and a trail under every finger (touchmarks.js), as
    // osu!droid: while fingers play, the game's cursor and its trail are
    // hidden (launchgame.js reads playback.touchCursors), so no finger's
    // cursor is the main one. On a phone or tablet from the start; on a
    // touch screen with a mouse, from the first touch until the mouse moves.
    var markLayer = null, marks = null;
    var touchDevice = "ontouchstart" in window;
    var handheld = false;
    try { handheld = touchDevice && window.matchMedia("(hover: none) and (pointer: coarse)").matches; } catch (e) { /* no */ }
    playback.touchCursors = handheld && !playback.autoplay && !playback.autopilot;
    var makeMarks = function () {
      var g = playback.game;
      markLayer = new PIXI.Container();
      markLayer.eventMode = 'none';
      var dotLayer = new PIXI.Container(); // under the cursors
      var cursorLayer = new PIXI.Container();
      markLayer.addChild(dotLayer, cursorLayer);
      var dropSprite = function (s) {
        if (s.parent) s.parent.removeChild(s);
        s.destroy();
      };
      // the game's trail, as it is drawn for this play (launchgame.js)
      var trail = null;
      if (g.trailTex && g.cursorTrail !== false) {
        var st = g.skinTrail;
        trail = {
          look: st ? (st.long ? "long" : "short") : "glow",
          width: g.trailTex.width,
          make: function () {
            var s = new PIXI.Sprite(g.trailTex);
            s.anchor.set(0.5);
            if (!st || st.long) s.blendMode = 'add';
            dotLayer.addChild(s);
            return s;
          },
          drop: dropSprite,
        };
      }
      marks = new TouchMarks(function () {
        var tex = (g.cursor && g.cursor.texture) ||
          (window.SkinStable && window.SkinStable.textures["cursor.png"]) || (window.Skin && window.Skin["cursor.png"]);
        var s = new PIXI.Sprite(tex || PIXI.Texture.WHITE);
        s.anchor.set(0.5);
        cursorLayer.addChild(s);
        return s;
      }, dropSprite, trail);
    };
    // each frame (launchgame.js): every finger's cursor and trail
    playback.paintTouches = function (now) {
      if (!touchDevice) return;
      var stage = playback.game.stage;
      if (!stage) return;
      if (!marks) makeMarks();
      // added once, over the playfield and the HUD (the game keeps its
      // cursor and trail layer over it; hidden while fingers play)
      if (markLayer.parent !== stage) stage.addChild(markLayer);
      marks.paint(touchInput.contacts.values(), now, 0.3 * (playback.game.cursorSize || 0.6));
    };
    playback.touchKick = function (now) { return marks ? marks.cursorScale(now) : 1; };
    var toField = function (p) {
      return { id: p.id, x: ((p.x - gfx.xoffset) / gfx.width) * 512, y: ((p.y - gfx.yoffset) / gfx.height) * 384 };
    };
    var touchInput = new TouchInput({
      held: function (b) { return buttons.held(b); },
      // touchinput.js decides each press: every one hits, at any finger
      press: function (b, e, at) {
        if (b) {
          countPress(b === "M1" ? 2 : 3);
          buttons.press(b, TOUCH);
        }
        if (touchInput.env.aims) {
          // at every finger alike: no movement prediction for any (-1)
          var k = judgeAt(e, at.map(toField), -1);
          // the cursor of the finger where it was judged pops
          if (marks) marks.kick(performance.now(), at[k >= 0 ? k : 0].id);
        } else {
          // Autopilot: at the game's cursor
          checkClickdown(e);
          if (marks) marks.kick(performance.now(), null);
        }
      },
      // the mouse may hold it too: then it stays down
      release: function (b) { buttons.release(b, TOUCH); },
      // any finger down holds sliders and spinners, button or not
      hold: function (on) { buttons.setTouchHold(on); },
      moveCursor: touchCursor,
      aims: !playback.autopilot,
      hits: !playback.relax,
    });
    // every finger, for sliders and spinners (playback.js), in osu!
    // pixels; none under Autopilot, which aims
    var touchPlaces = [];
    playback.game.touchPoints = function () {
      var n = 0;
      if (touchInput.env.aims) {
        for (var c of touchInput.contacts.values()) {
          var s = touchPlaces[n] || (touchPlaces[n] = { id: 0, x: 0, y: 0 });
          s.id = c.id;
          s.x = ((c.x - gfx.xoffset) / gfx.width) * 512;
          s.y = ((c.y - gfx.yoffset) / gfx.height) * 384;
          n++;
        }
      }
      touchPlaces.length = n;
      return touchPlaces;
    };
    // The touches of an event the game takes: not those on the Skip intro
    // button, which takes its own taps.
    var gameTouches = function (list) {
      var out = [];
      if (!list) return out;
      for (var i = 0; i < list.length; ++i) {
        var t = list[i];
        var onSkip = false;
        for (var el = t.target; el; el = el.parentNode) {
          if (el === playback.skipButton) { onSkip = true; break; }
        }
        if (!onSkip) out.push({ id: t.identifier, x: t.clientX, y: t.clientY });
      }
      return out;
    };
    var playing = function () {
      return !playback.game.paused && !playback.ended;
    };
    // what happened, for the performance report (perfreport.js)
    var note = function (kind, detail) {
      if (window.perfReport && window.perfReport.note) window.perfReport.note(kind, detail);
    };
    var idsOf = function (list) {
      var out = [];
      if (list) for (var i = 0; i < list.length; ++i) out.push(list[i].identifier);
      return out.join(",");
    };
    // A touch the game holds whose end never came (the system took the
    // fingers, or the element it started on went away) is not on the
    // screen any more: let it go (touchinput.js). e.touches: every touch
    // on the screen now.
    var dropLost = function (e) {
      if (!e.touches || !touchInput.contacts.size) return;
      var gone = touchInput.lost(Array.prototype.map.call(e.touches, function (t) { return t.identifier; }));
      if (gone.length) note("lost touch end", "touch " + gone.join(","));
    };
    var notedPause = false; // touches while paused: told once a pause
    var touchstartCallback = function (e) {
      dropLost(e);
      if (!playing()) { // the pause menu and results take the taps
        if (!notedPause && playback.game.paused && !playback.ended) {
          notedPause = true;
          note("touch while paused", "touch " + idsOf(e.changedTouches));
        }
        return;
      }
      notedPause = false;
      if (touchInput.start(gameTouches(e.changedTouches), e)) {
        e.preventDefault();
        if (touchInput.env.aims) playback.touchCursors = true;
      }
    };
    var touchmoveCallback = function (e) {
      if (!playing()) return;
      e.preventDefault(); // no scrolling or zooming under the game
      if (e.touches && e.touches.length < touchInput.contacts.size) dropLost(e);
      touchInput.move(gameTouches(e.changedTouches));
    };
    var touchendCallback = function (e) {
      if (e.type === "touchcancel") {
        note("touchcancel", "touch " + idsOf(e.changedTouches) + ", " + (e.touches ? e.touches.length : 0) + " left");
        // Three fingers or more cancelled at once in play, none left: the
        // system took them for its own gesture (a three-finger screenshot,
        // as on vivo and Xiaomi phones), which a page cannot stop
        if (!threeFingersSaid && playing() && e.changedTouches && e.changedTouches.length >= 3 &&
            !(e.touches && e.touches.length) && window.webosuMenu) {
          threeFingersSaid = true;
          window.webosuMenu.notify("The system took the three fingers for its own gesture (a three-finger screenshot or swipe), so the game lost them. Turn that gesture off in the system settings (search them for three finger).", { ms: 10000 });
        }
      }
      // a finger lifting lets its button go, paused or not
      var used = touchInput.end(gameTouches(e.changedTouches));
      dropLost(e);
      if (used && playing()) e.preventDefault();
    };

    // Touch devices have no Esc: a pause button in the top right corner,
    // outside the playfield, below the score of a bundled osu! skin, which
    // has it there (style/main.css places it). A tap pauses. Only touches that start on
    // it count, and one sliding off before it lifts does not; they stay
    // off the game's handlers on window. Back pauses too (launchgame.js).
    var PAUSE_SLIDE_PX = 24;
    var pauseButton = null;
    if ("ontouchstart" in window) {
      try {
        pauseButton = document.createElement("div");
        pauseButton.className = "touch-pause";
        if (window.SkinStable) pauseButton.classList.add("under-score");
        pauseButton.setAttribute("role", "button");
        pauseButton.setAttribute("aria-label", "Pause");
        var pressId = null;
        var pressX = 0, pressY = 0;
        var pauseNow = function () {
          pressId = null;
          pauseButton.classList.remove("pressed");
          if (playing() && typeof playback.pause === "function") playback.pause("pause button");
        };
        var findTouch = function (list) {
          if (!list) return null;
          for (var i = 0; i < list.length; ++i) if (list[i].identifier === pressId) return list[i];
          return null;
        };
        pauseButton.addEventListener("touchstart", function (e) {
          e.stopPropagation();
          e.preventDefault(); // no click after it
          var t = e.changedTouches && e.changedTouches[0];
          if (!playing() || pressId !== null || !t) return;
          pressId = t.identifier;
          pressX = t.clientX;
          pressY = t.clientY;
          pauseButton.classList.add("pressed");
        }, { passive: false });
        pauseButton.addEventListener("touchmove", function (e) {
          e.stopPropagation();
          var t = findTouch(e.changedTouches);
          // sliding away: not a tap
          if (t && Math.hypot(t.clientX - pressX, t.clientY - pressY) > PAUSE_SLIDE_PX) {
            pressId = null;
            pauseButton.classList.remove("pressed");
          }
        }, { passive: true });
        pauseButton.addEventListener("touchend", function (e) {
          e.stopPropagation();
          e.preventDefault();
          if (findTouch(e.changedTouches)) pauseNow();
        }, { passive: false });
        pauseButton.addEventListener("touchcancel", function (e) {
          e.stopPropagation();
          if (findTouch(e.changedTouches)) {
            pressId = null;
            pauseButton.classList.remove("pressed");
          }
        });
        // a mouse: a click pauses, and is not a hit
        pauseButton.addEventListener("mousedown", function (e) { e.stopPropagation(); });
        pauseButton.addEventListener("click", function (e) {
          e.stopPropagation();
          pauseNow();
        });
        document.body.appendChild(pauseButton);
      } catch (e) { pauseButton = null; }
    }
    playback.touchPauseButton = pauseButton;

    // Key events reach these callbacks first: through the gate that
    // keygate.js registers on window (capture phase) while the page loads,
    // before browser extensions add their listeners. Stopping propagation
    // keeps the hit keys from everything past window, such as extension
    // shortcuts on document (Video Speed Controller binds Z and X); other
    // listeners on window still see them, so the perf report counts them.
    // A fresh press (not an auto-repeat) of a key still held means its
    // release never came: let go in another window, or taken by a listener
    // before ours. It is a new press all the same, not one ignored as
    // "held already", so the key keeps hitting. The note says which key
    // events did come (keygate.js keeps the last few). After that, a key
    // that stops auto-repeating counts as let go (releaseguess.js).
    var lostReleases = 0;
    var quietKeysSaid = false;
    function letGoOfQuietKeys() {
      var code = releaseGuess.due(performance.now());
      if (!code) return;
      for (var b of ["K1", "K2"]) {
        if (pressedBy[b] !== code || !buttons.heldBy(b, KEY)) continue;
        buttons.release(b, KEY);
        if (!quietKeysSaid) {
          quietKeysSaid = true;
          note("key", b + " let go: it stopped auto-repeating, and its releases go missing");
        }
      }
    }
    // the physical key (e.code) that pressed each: its release lets go even
    // when it comes with another keyCode (229 from an input method)
    var pressedBy = { K1: "", K2: "" };
    var keydownCallback = function (e) {
      if (playback.game.paused || playback.ended) return;
      var k1 = e.keyCode == playback.game.K1keycode;
      if (!k1 && e.keyCode != playback.game.K2keycode) return;
      // auto-repeat of a held key is the game's too
      e.preventDefault();
      e.stopPropagation();
      var button = k1 ? "K1" : "K2";
      if (e.repeat) {
        // held on: after its release was guessed (or before the map
        // started) it holds again, without a new hit
        pressedBy[button] = e.code || "";
        buttons.press(button, KEY);
        return;
      }
      if (buttons.heldBy(button, KEY)) {
        releaseGuess.markLost(pressedBy[button] || e.code || "");
        buttons.release(button, KEY);
        if (++lostReleases <= 3) {
          var seen = keyGate && keyGate.recent ? keyGate.recent.slice(0, -1).join(", ") : "";
          note("key", button + " pressed again, its release never came" + (seen ? " (before: " + seen + ")" : ""));
        }
      }
      pressedBy[button] = e.code || "";
      if (!buttons.press(button, KEY)) return;
      countPress(k1 ? 0 : 1);
      checkClickdown(e);
    };
    var keyupCallback = function (e) {
      var code = e.code || "";
      if (e.keyCode == playback.game.K1keycode || (code && code === pressedBy.K1)) buttons.release("K1", KEY);
      else if (e.keyCode == playback.game.K2keycode || (code && code === pressedBy.K2)) buttons.release("K2", KEY);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    var keyHandler = function (e) {
      if (e.type === "keydown") {
        releaseGuess.down(e.code || "", !!e.repeat, e.timeStamp || 0);
        keydownCallback(e);
      } else if (e.type === "keyup") {
        releaseGuess.up(e.code || "");
        keyupCallback(e);
      }
    };
    var keyGate = playback.game.window.hitKeyGate || null;

    // The mouse moves the cursor in Normal mode and Relax mode.
    if (!playback.autoplay && !playback.autopilot) {
      playback.game.window.addEventListener("mousemove", mousemoveCallback);
    }

    // Touches aim (not under Autopilot) and hit (not under Relax): see
    // touchInput. passive: false, so preventDefault keeps the page still.
    if (!playback.autoplay && "ontouchstart" in window) {
      playback.game.window.addEventListener("touchstart", touchstartCallback, { passive: false });
      playback.game.window.addEventListener("touchmove", touchmoveCallback, { passive: false });
      playback.game.window.addEventListener("touchend", touchendCallback, { passive: false });
      playback.game.window.addEventListener("touchcancel", touchendCallback, { passive: false });
    }

    // Mouse buttons and hit keys hit in Normal mode and Autopilot mode.
    if (!playback.autoplay && !playback.relax) {
      if (playback.game.allowMouseButton) {
        playback.game.window.addEventListener("mousedown", mousedownCallback);
        playback.game.window.addEventListener("mouseup", mouseupCallback);
      }

      // Keyboard Clicking: see the comment on keydownCallback. Without the
      // gate (a page that doesn't load keygate.js), listen on window in the
      // capture phase from now on, after any extension already listening there.
      if (keyGate) {
        keyGate.handler = keyHandler;
      } else {
        playback.game.window.addEventListener("keydown", keyHandler, true);
        playback.game.window.addEventListener("keyup", keyHandler, true);
      }
    }

    if (lock) {
      playback.game.window.addEventListener("mousedown", lockGesture, true);
      playback.game.window.addEventListener("keydown", lockGesture, true);
      // the click that started the map may still count
      lock.wanted = true;
    }

    playback.game.cleanupPlayerActions = function () {
      playback.game.updatePlayerActions = function () {};
      playback.game.window.removeEventListener("mousemove", mousemoveCallback);
      playback.game.window.removeEventListener("mousedown", mousedownCallback);
      playback.game.window.removeEventListener("mouseup", mouseupCallback);
      if (keyGate && keyGate.handler === keyHandler) keyGate.handler = null;
      // the capture flag must match, or the listener stays
      playback.game.window.removeEventListener("keydown", keyHandler, true);
      playback.game.window.removeEventListener("keyup", keyHandler, true);
      playback.game.window.removeEventListener("touchstart", touchstartCallback);
      playback.game.window.removeEventListener("touchmove", touchmoveCallback);
      playback.game.window.removeEventListener("touchend", touchendCallback);
      playback.game.window.removeEventListener("touchcancel", touchendCallback);
      touchInput.reset();
      if (playback.game.touchPoints) playback.game.touchPoints = null;
      if (marks) marks.clear();
      if (markLayer) {
        if (markLayer.parent) markLayer.parent.removeChild(markLayer);
        markLayer.destroy();
      }
      if (pauseButton && pauseButton.parentNode) pauseButton.parentNode.removeChild(pauseButton);
      if (playback.touchPauseButton === pauseButton) playback.touchPauseButton = null;
      if (lock) {
        playback.game.window.removeEventListener("mousedown", lockGesture, true);
        playback.game.window.removeEventListener("keydown", lockGesture, true);
        lock.dispose();
        if (playback.mouseLock === lock) playback.mouseLock = null;
      }
    };
  };

  export default playerActions;
