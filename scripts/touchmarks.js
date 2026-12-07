// @ts-check
// Feedback under the fingers in touch play, as osu!droid draws a cursor
// under each finger. Every finger on the screen but the one driving the
// cursor (the cursor itself is there) shows the cursor, fainter: it pops
// as the finger lands and fades as it lifts. A press by any finger also
// makes the cursor pop, where the hit is judged, so each tap of the other
// hand shows there, though a button stays held all through a stream.
//
// The sprites come from outside (make, drop): this keeps the timing and
// the look, and is tested without a renderer.

export const LAND_MS = 140; // the pop as a finger lands
export const LIFT_MS = 180; // the fade as it lifts
export const KICK_MS = 160; // the cursor's pop at a press
export const MARK_ALPHA = 0.55;
export const MARK_POP = 0.35; // a mark starts 35% bigger
export const KICK_POP = 0.25; // the cursor, 25%

/**
 * A mark's look, ms after its finger landed and after it lifted (-1: it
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
 * The cursor's size, ms after the last press (1: none lately).
 * @param {number} sincePress
 */
export function kickScale(sincePress) {
  var t = Math.min(1, Math.max(0, sincePress / KICK_MS));
  return 1 + KICK_POP * (1 - t) * (1 - t);
}

/**
 * @template S
 * @typedef {{ sprite: S, landedAt: number, liftedAt: number }} Mark
 */

/** @template {{ x: number, y: number, alpha: number, scale: { x: number, y: number } }} S */
export class TouchMarks {
  /**
   * @param {() => S} make a sprite, shown
   * @param {(s: S) => void} drop let it go
   */
  constructor(make, drop) {
    this.make = make;
    this.drop = drop;
    /** @type {Map<number, Mark<S>>} by touch id */
    this.live = new Map();
    this.kickAt = -1e9;
  }

  /**
   * Each frame: the touches down now, the one driving the cursor, the time.
   * @param {Iterable<{ id: number, x: number, y: number }>} touches
   * @param {number | null} driverId
   * @param {number} now ms
   * @param {number} size the cursor's scale
   */
  paint(touches, driverId, now, size) {
    /** @type {Set<number>} */
    var seen = new Set();
    for (var c of touches) {
      if (c.id === driverId) continue; // the cursor is there
      seen.add(c.id);
      var m = this.live.get(c.id);
      // a fading mark whose touch id came back (browsers reuse them) is
      // a new finger
      if (m && m.liftedAt >= 0) { m.landedAt = now; m.liftedAt = -1; }
      if (!m) {
        m = { sprite: this.make(), landedAt: now, liftedAt: -1 };
        this.live.set(c.id, m);
      }
      m.sprite.x = c.x;
      m.sprite.y = c.y;
    }
    var self = this;
    this.live.forEach(function (mk, id) {
      if (!seen.has(id) && mk.liftedAt < 0) {
        // the finger became the driver: the cursor takes over at once
        if (id === driverId) { self.drop(mk.sprite); self.live.delete(id); return; }
        mk.liftedAt = now;
      }
      var look = markLook(now - mk.landedAt, mk.liftedAt < 0 ? -1 : now - mk.liftedAt);
      if (!look) { self.drop(mk.sprite); self.live.delete(id); return; }
      mk.sprite.alpha = look.alpha;
      mk.sprite.scale.x = mk.sprite.scale.y = size * look.scale;
    });
  }

  /** A press: the cursor pops. @param {number} now */
  kick(now) { this.kickAt = now; }

  /** The cursor's scale factor now. @param {number} now */
  cursorScale(now) { return kickScale(now - this.kickAt); }

  /** Let every mark go (the map closed or restarted). */
  clear() {
    var self = this;
    this.live.forEach(function (mk) { self.drop(mk.sprite); });
    this.live.clear();
    this.kickAt = -1e9;
  }
}
