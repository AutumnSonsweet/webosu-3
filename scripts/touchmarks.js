// @ts-check
// The cursors of touch play, as osu!droid draws them: every finger on the
// screen has a cursor of its own with a trail of its own, and none is the
// main one (the game's own cursor is hidden while fingers play,
// launchgame.js). A cursor pops as its finger lands and fades as it lifts.
// A press pops the cursor of the finger it was judged at (touchinput.js:
// the finger on the object, which may not be the one that pressed), so a
// tap of one hand shows where the other rests.
//
// Each trail is drawn as the game draws the cursor's (launchgame.js): with
// a bundled skin's cursortrail, a long line of dots every fifth of a dot's
// width fading over 500 ms (the skin has a cursormiddle), or a dot each
// frame fading over 150 ms; else WebOsu's glow dots, one each 4 pixels
// moved (10 ms apart at least), fading over 240 ms. A finger's trail
// starts where it lands.
//
// The sprites come from outside (make, drop, and the trail's): this keeps
// the timing and the look, and is tested without a renderer.

export const LAND_MS = 140; // the pop as a finger lands
export const LIFT_MS = 180; // the fade as it lifts
export const KICK_MS = 160; // the pop at a press
export const MARK_ALPHA = 1; // the same as the game's cursor
export const MARK_POP = 0.35; // a cursor starts 35% bigger
export const KICK_POP = 0.25; // and 25% at a press
/** fade: ms a dot lasts; cap: dots kept for every finger together */
export const TRAIL_LOOKS = {
  long: { fade: 500, cap: 1024 },
  short: { fade: 150, cap: 96 },
  glow: { fade: 240, cap: 80 },
};
export const GLOW_PEAK = 0.7; // as the game's glow dots with a button held
export const GLOW_SIZE = 0.38 / 0.3; // their size, to the cursor's

/**
 * A cursor's look, ms after its finger landed and after it lifted (-1: it
 * is down). Null once it has faded.
 * @param {number} sinceLand
 * @param {number} sinceLift
 * @returns {{ alpha: number, scale: number } | null}
 */
export function markLook(sinceLand, sinceLift) {
  var t = Math.min(1, Math.max(0, sinceLand / LAND_MS));
  var scale = 1 + MARK_POP * (1 - t) * (1 - t);
  var alpha = MARK_ALPHA;
  if (sinceLift >= 0) {
    var u = sinceLift / LIFT_MS;
    if (u >= 1) return null;
    alpha *= 1 - u;
    scale *= 1 - 0.2 * u;
  }
  return { alpha: alpha, scale: scale };
}

/**
 * A cursor's size, ms after the last press judged at it (1: none lately).
 * @param {number} sincePress
 */
export function kickScale(sincePress) {
  var t = Math.min(1, Math.max(0, sincePress / KICK_MS));
  return 1 + KICK_POP * (1 - t) * (1 - t);
}

/** @typedef {{ x: number, y: number, alpha: number, scale: { x: number, y: number } }} SpriteLike */
/**
 * @template S
 * @typedef {{ sprite: S, landedAt: number, liftedAt: number, kickAt: number,
 *   lastX: number, lastY: number, lastT: number, carry: number, dotT: number }} Mark
 * lastX, lastY: where its trail was last laid; lastT: the last frame;
 * carry: the long trail's way since its last dot; dotT: its last dot
 */
/**
 * @template S
 * @typedef {{ look: "long" | "short" | "glow", width: number, make: () => S, drop: (s: S) => void }} TrailKind
 * width: the dot texture's, in pixels (the long trail's spacing)
 */
/**
 * @template S
 * @typedef {{ sprite: S, born: number, active: boolean }} Dot
 */

/** @template {SpriteLike} S */
export class TouchMarks {
  /**
   * @param {() => S} make a cursor sprite, shown
   * @param {(s: S) => void} drop let it go
   * @param {TrailKind<S> | null} [trail] the trails' dots; none without
   */
  constructor(make, drop, trail) {
    this.make = make;
    this.drop = drop;
    this.trail = trail || null;
    /** @type {Map<number, Mark<S>>} by touch id */
    this.live = new Map();
    /** @type {Dot<S>[]} every finger's trail dots, a ring */
    this.dots = [];
    this.dotNext = 0;
    this.kickAt = -1e9;
  }

  /** @param {Mark<S>} m @param {number} x @param {number} y @param {number} now */
  land(m, x, y, now) {
    m.landedAt = now;
    m.liftedAt = -1;
    m.kickAt = -1e9;
    m.lastX = x;
    m.lastY = y;
    m.lastT = now;
    m.carry = 0;
    m.dotT = -1e9;
  }

  /**
   * Each frame: the touches down now, the time.
   * @param {Iterable<{ id: number, x: number, y: number }>} touches
   * @param {number} now ms
   * @param {number} size the cursor's scale
   */
  paint(touches, now, size) {
    /** @type {Set<number>} */
    var seen = new Set();
    for (var c of touches) {
      seen.add(c.id);
      var m = this.live.get(c.id);
      // a fading cursor whose touch id came back (browsers reuse them) is
      // a new finger
      if (m && m.liftedAt >= 0) this.land(m, c.x, c.y, now);
      if (!m) {
        m = /** @type {Mark<S>} */ ({ sprite: this.make() });
        this.land(m, c.x, c.y, now);
        this.live.set(c.id, m);
      }
      this.lay(m, c.x, c.y, now, size);
      m.sprite.x = c.x;
      m.sprite.y = c.y;
    }
    var self = this;
    this.live.forEach(function (mk, id) {
      if (!seen.has(id) && mk.liftedAt < 0) mk.liftedAt = now;
      var look = markLook(now - mk.landedAt, mk.liftedAt < 0 ? -1 : now - mk.liftedAt);
      if (!look) { self.drop(mk.sprite); self.live.delete(id); return; }
      mk.sprite.alpha = look.alpha;
      mk.sprite.scale.x = mk.sprite.scale.y = size * look.scale * kickScale(now - mk.kickAt);
    });
    this.fade(now, size);
  }

  /**
   * A finger's trail, from where it was to (x, y).
   * @param {Mark<S>} m @param {number} x @param {number} y @param {number} now @param {number} size
   */
  lay(m, x, y, now, size) {
    var trail = this.trail;
    if (!trail) return;
    var gap = Math.max(0, now - m.lastT);
    m.lastT = now;
    // a stalled frame: the straight line is not the way the finger went
    if (gap > 100) {
      m.lastX = x;
      m.lastY = y;
      m.carry = 0;
    }
    var moved = Math.hypot(x - m.lastX, y - m.lastY);
    if (trail.look === "long") {
      var step = Math.max(0.75, trail.width * size / 2.5);
      if (moved > 0) {
        var d = step - m.carry;
        for (; d <= moved; d += step) {
          var f = d / moved;
          this.dot(m.lastX + (x - m.lastX) * f, m.lastY + (y - m.lastY) * f, now - (1 - f) * gap);
        }
        m.carry = moved - (d - step);
      }
      m.lastX = x;
      m.lastY = y;
    } else if (trail.look === "short") {
      // a millisecond's leeway: frames at 60 Hz come a hair early as often
      if (now - m.dotT >= 1000 / 60 - 1) {
        m.dotT = now;
        this.dot(x, y, now);
      }
    } else if (moved > 4 && now - m.dotT > 10) {
      m.dotT = now;
      m.lastX = x;
      m.lastY = y;
      this.dot(x, y, now);
    }
  }

  /** @param {number} x @param {number} y @param {number} born */
  dot(x, y, born) {
    var trail = /** @type {TrailKind<S>} */ (this.trail);
    var cap = TRAIL_LOOKS[trail.look].cap;
    /** @type {Dot<S>} */
    var d;
    if (this.dots.length < cap) {
      d = { sprite: trail.make(), born: born, active: true };
      this.dots.push(d);
    } else {
      d = this.dots[this.dotNext % cap];
    }
    this.dotNext++;
    d.sprite.x = x;
    d.sprite.y = y;
    d.born = born;
    d.active = true;
  }

  /** The dots fading. @param {number} now @param {number} size */
  fade(now, size) {
    if (!this.trail) return;
    var look = this.trail.look;
    var life = TRAIL_LOOKS[look].fade;
    for (var i = 0; i < this.dots.length; ++i) {
      var d = this.dots[i];
      if (!d.active) continue;
      var u = Math.max(0, (now - d.born) / life);
      var s = d.sprite;
      if (u >= 1) {
        // off screen at alpha 0 rather than hidden: toggling visibility
        // makes Pixi rebuild its render list (launchgame.js does the same)
        d.active = false;
        s.alpha = 0;
        s.x = s.y = -1e4;
        continue;
      }
      if (look === "glow") {
        s.alpha = GLOW_PEAK * (1 - u);
        s.scale.x = s.scale.y = size * GLOW_SIZE * (1 - 0.55 * u);
      } else {
        s.alpha = 1 - u;
        s.scale.x = s.scale.y = size;
      }
    }
  }

  /**
   * A press judged at a finger: its cursor pops. id null: the game's
   * cursor (Autopilot, where fingers only tap). A finger with no cursor yet
   * (one just landing, which pops anyway): nothing more.
   * @param {number} now
   * @param {number | null} [id]
   */
  kick(now, id) {
    if (id === null || id === undefined) { this.kickAt = now; return; }
    var m = this.live.get(id);
    if (m && m.liftedAt < 0) m.kickAt = now;
  }

  /** The game's cursor's scale factor now. @param {number} now */
  cursorScale(now) { return kickScale(now - this.kickAt); }

  /** Let every cursor and dot go (the map closed or restarted). */
  clear() {
    var self = this;
    this.live.forEach(function (mk) { self.drop(mk.sprite); });
    this.live.clear();
    if (this.trail) {
      var trail = this.trail;
      this.dots.forEach(function (d) { trail.drop(d.sprite); });
    }
    this.dots = [];
    this.dotNext = 0;
    this.kickAt = -1e9;
  }
}
